import { useEffect, useRef, useState } from 'react'
import { loadSlots } from '../../../services/booking'
import { zonedNow } from '../../../services/business'
import { parseDateKey, toDateKey } from '../../../services/dates'
import { WEEK, clock } from '../../../services/hours'

// The page's promise in one line: the next real free time for the first service on the menu,
// asked from the same free-times call the booking sheet uses. At most two lookups: today, then the
// next open day. Nothing shows while it loads or if it fails; the page never waits for it.

const LOOKUPS = 2
const AHEAD = 14

const firstBookable = (services) => services.find((s) => !s.is_addon && s.is_active !== false && Number(s.duration_minutes) > 0)

const dayLabel = (offset, date) => {
    if (offset === 0) return 'Today'
    if (offset === 1) return 'Tomorrow'
    return WEEK.find((d) => d.dow === date.getDay()).long
}

export const useNextFree = ({ business, services, week, skip = false }) => {
    const [next, setNext] = useState(null)
    const service = firstBookable(services || [])
    const serviceId = service?.id
    const serviceRef = useRef(service)
    serviceRef.current = service
    const businessId = business?.id
    const timeZone = business?.timezone || 'Europe/Lisbon'

    useEffect(() => {
        setNext(null)
        if (skip || !businessId || !serviceId || !week?.some((day) => day.length > 0)) return undefined
        let cancelled = false
        const find = async () => {
            const { dateKey, minutes } = zonedNow(timeZone)
            const today = parseDateKey(dateKey)
            let asked = 0
            for (let offset = 0; offset < AHEAD && asked < LOOKUPS; offset += 1) {
                const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
                const open = week[date.getDay()]
                if (!open?.length) continue
                if (offset === 0 && open[open.length - 1].end <= minutes) continue
                asked += 1
                const key = toDateKey(date)
                const free = await loadSlots({ businessId, serviceId, dateKey: key })
                const first = free.find((m) => offset > 0 || m > minutes)
                if (first != null) {
                    if (!cancelled) setNext({ service: serviceRef.current, dateKey: key, offset, minutes: first, day: dayLabel(offset, date), time: clock(first), label: `${dayLabel(offset, date)} ${clock(first)}` })
                    return
                }
            }
        }
        find().catch((err) => console.error('Next free time failed:', err))
        return () => { cancelled = true }
    }, [businessId, serviceId, timeZone, week, skip])

    return next
}

// A card's free times (Browse, Just joined): up to max times on the first open day that has any,
// for the business's first service. One lookup, two at most; nothing while it loads or if it fails.
export const useFirstTimes = ({ businessId, serviceId, week, timeZone = 'Europe/Lisbon', max = 3, skip = false }) => {
    const [times, setTimes] = useState(null)

    useEffect(() => {
        setTimes(null)
        if (skip || !businessId || !serviceId || !week?.some((day) => day.length > 0)) return undefined
        let cancelled = false
        const find = async () => {
            const { dateKey, minutes } = zonedNow(timeZone)
            const today = parseDateKey(dateKey)
            let asked = 0
            for (let offset = 0; offset < AHEAD && asked < LOOKUPS; offset += 1) {
                const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
                const open = week[date.getDay()]
                if (!open?.length) continue
                if (offset === 0 && open[open.length - 1].end <= minutes) continue
                asked += 1
                const free = (await loadSlots({ businessId, serviceId, dateKey: toDateKey(date) })).filter((m) => offset > 0 || m > minutes)
                if (free.length) {
                    if (!cancelled) setTimes({ day: dayLabel(offset, date), list: free.slice(0, max).map(clock) })
                    return
                }
            }
        }
        find().catch((err) => console.error('Free times failed:', err))
        return () => { cancelled = true }
    }, [businessId, serviceId, timeZone, week, max, skip])

    return times
}

// The service offered first: up to max free times across the next open days (today 16:00, today
// 18:30, Thu 10:30), each one bookable in a tap. Three lookups at most; nothing while it loads.
export const useFirstSlots = ({ businessId, service, week, timeZone = 'Europe/Lisbon', max = 3, skip = false }) => {
    const [slots, setSlots] = useState(null)
    const serviceId = service?.id

    useEffect(() => {
        setSlots(null)
        if (skip || !businessId || !serviceId || !week?.some((day) => day.length > 0)) return undefined
        let cancelled = false
        const find = async () => {
            const { dateKey, minutes } = zonedNow(timeZone)
            const today = parseDateKey(dateKey)
            const found = []
            let asked = 0
            for (let offset = 0; offset < AHEAD && asked < 3 && found.length < max; offset += 1) {
                const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
                const open = week[date.getDay()]
                if (!open?.length) continue
                if (offset === 0 && open[open.length - 1].end <= minutes) continue
                asked += 1
                const key = toDateKey(date)
                const free = (await loadSlots({ businessId, serviceId, dateKey: key })).filter((m) => offset > 0 || m > minutes)
                // Spread over the day rather than three in a row: first, then an hour or more apart.
                for (const m of free) {
                    if (found.length >= max) break
                    const last = found[found.length - 1]
                    if (last && last.dateKey === key && m - last.minutes < 60) continue
                    found.push({ dateKey: key, minutes: m, day: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : WEEK.find((d) => d.dow === date.getDay()).short, time: clock(m) })
                }
            }
            if (!cancelled) setSlots(found)
        }
        find().catch((err) => { console.error('First times failed:', err); if (!cancelled) setSlots([]) })
        return () => { cancelled = true }
    }, [businessId, serviceId, timeZone, week, max, skip])

    return slots
}
