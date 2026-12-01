import { useState } from 'react'
import { CalendarPlus, Download } from 'lucide-react'
import { calendarEvent, downloadIcs, googleCalendarUrl } from '../../services/calendar'
import { Button, Sheet } from '../ui'
import '../../styles/client/booking-sheet.css'

// Two ways in, because there are two calendar worlds: Google, and everything that opens an .ics file.
// polish1 (P16): compact, beside a booking's other actions, it is one secondary button like Chat and
// Change time; the two calendars are offered when it is pressed, so the card has one button look.
const CompactCalendar = ({ event }) => {
    const [open, setOpen] = useState(false)
    return (
        <>
            <Button variant="secondary" icon={CalendarPlus} className="lc-cal-open" onClick={() => setOpen(true)}>Add to calendar</Button>
            {open && (
                <Sheet open onClose={() => setOpen(false)} title="Add to your calendar">
                    <div className="lc-cal__choices">
                        <Button variant="secondary" size="lg" full icon={CalendarPlus} href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>Google Calendar</Button>
                        <Button variant="secondary" size="lg" full icon={Download} onClick={() => { downloadIcs(event); setOpen(false) }}>Apple or Outlook</Button>
                    </div>
                </Sheet>
            )}
        </>
    )
}

export const AddToCalendar = ({ booking, compact = false }) => {
    const event = calendarEvent(booking)
    if (compact) return <CompactCalendar event={event} />
    return (
        <div className={`lc-cal${compact ? ' lc-cal--compact' : ''}`} role="group" aria-label="Add to calendar">
            {!compact && <p className="lc-cal__title">Add it to your calendar</p>}
            <div className="lc-cal__actions">
                <a className="lc-cal__btn" href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">
                    <CalendarPlus size={16} aria-hidden="true" />
                    <span>Google Calendar</span>
                </a>
                <button type="button" className="lc-cal__btn" onClick={() => downloadIcs(event)}>
                    <Download size={16} aria-hidden="true" />
                    <span>Apple or Outlook</span>
                </button>
            </div>
        </div>
    )
}
