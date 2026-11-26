// AdminDash: the section dispatcher. Each section loads its own data. adminfix5: the archive (old
// landing visits, waitlist, partnership requests) is gone.

import CallsChatTab from './tabs/CallsChatTab'
import ErrorsTab from './tabs/ErrorsTab'
import OverviewTab from './tabs/OverviewTab'
import BusinessesTab from './tabs/BusinessesTab'
import BookingsTab from './tabs/BookingsTab'
import PeopleTab from './tabs/PeopleTab'
import SupportTab from './tabs/SupportTab'
import BlocksTab from './tabs/BlocksTab'
import ReliabilityTab from './tabs/ReliabilityTab'
import VerificationTab from './tabs/VerificationTab'
import WhatsAppTab from './tabs/WhatsAppTab'
import DemandTab from './tabs/DemandTab'
import TrafficTab from './tabs/TrafficTab'
import GalleryTab from './tabs/GalleryTab'

const AdminDash = ({
    activeSection,
    setActiveSection,
    onSupportCount,
    onBlocksCount,
    onVerifyCount,
    onGalleryCount,
}) => {
    if (activeSection === 'overview') return <div className="admin-dashboard"><OverviewTab onGo={setActiveSection} /></div>
    if (activeSection === 'businesses') return <div className="admin-dashboard"><BusinessesTab onGo={setActiveSection} /></div>
    if (activeSection === 'bookings') return <div className="admin-dashboard"><BookingsTab onGo={setActiveSection} /></div>
    if (activeSection === 'people') return <div className="admin-dashboard"><PeopleTab onGo={setActiveSection} /></div>
    if (activeSection === 'support') return <div className="admin-dashboard"><SupportTab onCount={onSupportCount} /></div>
    if (activeSection === 'blocks') return <div className="admin-dashboard"><BlocksTab onCount={onBlocksCount} onGo={setActiveSection} /></div>
    if (activeSection === 'reliability') return <div className="admin-dashboard"><ReliabilityTab onGo={setActiveSection} /></div>
    if (activeSection === 'verification') return <div className="admin-dashboard"><VerificationTab onCount={onVerifyCount} onGo={setActiveSection} /></div>
    if (activeSection === 'gallery') return <div className="admin-dashboard"><GalleryTab onCount={onGalleryCount} /></div>
    if (activeSection === 'whatsapp') return <div className="admin-dashboard"><WhatsAppTab onGo={setActiveSection} /></div>
    if (activeSection === 'traffic') return <div className="admin-dashboard"><TrafficTab /></div>
    if (activeSection === 'demand') return <div className="admin-dashboard"><DemandTab /></div>
    if (activeSection === 'calls') return <div className="admin-dashboard"><CallsChatTab onGo={setActiveSection} /></div>
    if (activeSection === 'errors') return <div className="admin-dashboard"><ErrorsTab /></div>
    return <div className="admin-dashboard"><OverviewTab onGo={setActiveSection} /></div>
}

export default AdminDash
