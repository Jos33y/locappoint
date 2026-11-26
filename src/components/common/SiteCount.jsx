import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { countView } from '../../services/siteStats'

// traffic1: every public page shown is counted, without cookies (services/siteStats).
const SiteCount = () => {
    const { pathname } = useLocation()
    useEffect(() => { countView(pathname) }, [pathname])
    return null
}

export default SiteCount
