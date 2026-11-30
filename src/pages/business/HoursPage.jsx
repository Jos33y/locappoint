import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Button, Skeleton } from '../../components/ui'
import { useWorkspace } from '../../components/business/WorkspaceContext'
import { HoursEditor } from '../../components/business/HoursEditor'
import { openStatus } from '../../components/business/PublicPageView'
import SaveState from '../../components/business/SaveState'
import { useIsDesktop } from '../../components/business/useIsDesktop'
import { useAutosave } from '../../components/business/useAutosave'
import { BufferCard, ClosedDates } from '../../components/business/HoursExtras'
import { hasOpenDay, rowsFromWeek, weekFromRows, weekProblems } from '../../services/hours'
import { loadSetup, saveHours } from '../../services/setup'
import { pageUrl } from '../../services/links'
import { zonedNow } from '../../services/business'
import '../../styles/business/services-hours.css'
import HubTabs from '../../components/business/HubTabs'

const snapshot = (week) => JSON.stringify(rowsFromWeek(week))

const LoadingState = () => (
    <div className="biz-page biz-sh" aria-busy="true">
        <header className="biz-page__head">
            <div>
                <Skeleton width={180} height={28} />
                <Skeleton width={240} height={14} />
            </div>
        </header>
        <HubTabs />
        <div className="biz-sh__column">
            <Skeleton height={88} radius={16} />
            <Skeleton height={220} radius={16} />
        </div>
    </div>
)

const HoursPage = () => {
    const isDesktop = useIsDesktop()
    const { business: shellBusiness, reloadWorkspace, notify } = useWorkspace()
    const [phase, setPhase] = useState('loading')
    const [timezone, setTimezone] = useState('Europe/Lisbon')
    const [buffer, setBuffer] = useState(0)
    const [rows, setRows] = useState([])
    const [week, setWeek] = useState(null)
    const [savedKey, setSavedKey] = useState('')
    const [startedEmpty, setStartedEmpty] = useState(false)
    const current = useRef({ week, rows })
    current.current = { week, rows }

    const load = useCallback(async () => {
        setPhase('loading')
        try {
            const data = await loadSetup(shellBusiness.id)
            const loaded = weekFromRows(data.hours)
            setTimezone(data.business.timezone || 'Europe/Lisbon')
            setBuffer(data.business.buffer_minutes || 0)
            setRows(data.hours)
            setWeek(loaded)
            setSavedKey(snapshot(loaded))
            setStartedEmpty(!hasOpenDay(loaded))
            setPhase('ready')
        } catch (err) {
            console.error('Hours load failed:', err)
            setPhase('failed')
        }
    }, [shellBusiness.id])

    useEffect(() => { load() }, [load])

    const valid = Boolean(week) && hasOpenDay(week) && weekProblems(week).every((p) => !p)
    const key = useMemo(() => (week ? snapshot(week) : ''), [week])
    const dirty = phase === 'ready' && key !== savedKey

    const autosave = useAutosave({
        pending: dirty && valid ? key : '',
        ready: phase === 'ready',
        blocked: dirty && !valid,
        delay: 900,
        save: async () => {
            const sent = current.current.week
            const saved = await saveHours(shellBusiness.id, sent, current.current.rows)
            setRows(saved)
            setSavedKey(snapshot(weekFromRows(saved)))
            reloadWorkspace()
        },
    })

    const status = useMemo(() => (week && hasOpenDay(week) ? openStatus(week, timezone) : null), [week, timezone])

    if (phase === 'loading') return <LoadingState />
    if (phase === 'failed') {
        return (
            <div className="biz-page biz-sh">
                <HubTabs />
                <div className="biz-state" role="alert">
                    <p>We could not load your hours. Check your connection and try again.</p>
                    <Button variant="secondary" onClick={load}>Try again</Button>
                </div>
            </div>
        )
    }

    return (
        <div className="biz-page biz-sh">
            <header className="biz-page__head biz-sh__head">
                <div>
                    <h1 className="biz-page__title">Opening hours</h1>
                    <p className="biz-page__sub">When clients can book you.</p>
                </div>
                <div className="biz-sh__headside">
                    <SaveState state={autosave.state} onRetry={autosave.retry} blockedText={week && hasOpenDay(week) ? 'Fix the highlighted hours to save them' : 'Open at least one day to save your hours'} showMe=".biz-sched" />
                    <Button variant="secondary" size="sm" iconRight={ArrowUpRight} href={pageUrl(shellBusiness.slug)} target="_blank" rel="noopener noreferrer">View live page</Button>
                </div>
            </header>
            <HubTabs />

            <div className="biz-sh__column">
                <HoursEditor week={week} onChange={setWeek} templates={startedEmpty} timeZone={timezone} status={status} weekAt={isDesktop ? 'top' : 'bottom'} />
                <p className="biz-sh__tip">Clients can book any time inside these hours. Changes do not move bookings already made.</p>
                <BufferCard businessId={shellBusiness.id} value={buffer} onSaved={setBuffer} notify={notify} />
                <ClosedDates businessId={shellBusiness.id} todayKey={zonedNow(timezone).dateKey} notify={notify} />
            </div>
        </div>
    )
}

export default HoursPage
